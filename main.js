// main.js — inicialização: escolhe o jogo, monta jogadores (pessoas, bots ou
// amigos online), liga motor e interface e guarda configurações e estatísticas.
import { Partida } from './engine.js';
import { criarBot } from './bots.js';
import { PartidaCopas, criarBotCopas } from './copas.js';
import { PartidaCanastra, criarBotCanastra } from './canastra.js';
import { Cancelada, FimDosHumanos, esc, desativarMesas } from './comum.js';
import { UICacheta, REGRAS_CACHETA } from './ui.js';
import { UICopas, REGRAS_COPAS } from './ui-copas.js';
import { UICanastra, REGRAS_CANASTRA } from './ui-canastra.js';
import { PartidaTruco, criarBotTruco } from './truco.js';
import { UITruco, REGRAS_TRUCO } from './ui-truco.js';
import { PartidaDomino, criarBotDomino } from './domino.js';
import { UIDomino, REGRAS_DOMINO } from './ui-domino.js';
import { PartidaVinteum, criarBotVinteum } from './vinteum.js';
import { UIVinteum, REGRAS_VINTEUM } from './ui-vinteum.js';
import { PartidaUltima, criarBotUltima, MODOS, opcoesValidas } from './ultima.js';
import { UIUltima, REGRAS_ULTIMA } from './ui-ultima.js';
import { PartidaLeilao, criarBotLeilao, opcoesLeilao } from './leilao.js';
import { UILeilao, REGRAS_LEILAO } from './ui-leilao.js';
import { mostrarInicio, mostrarMenu, totalDeJogadores, botsDaPartida, maxNaMesa, emDuplas, NOMES_JOGO, FORMATO } from './menu.js';
import { Sala, Convidado, AgenteRemoto, PartidaEspelho, retrato, retratoPlateia } from './online.js';
import { Social } from './social.js';
import { duelo } from './sinuca.js';
import { lerRanking, somar, apagarRanking, htmlRanking } from './ranking.js';
import * as arte from './arte.js';

const CHAVE_CONFIG = 'cacheta.config';
const NOMES_BOTS = ['Bolsonaro', 'Lula', 'Neymar', 'Trump', 'Putin'];
const CONFIG_PADRAO = {
  jogo: 'cacheta',
  humanos: ['Você'],
  nBots: 3,
  mesmoNivel: true,
  nivelTodos: 2,
  niveis: [2, 2, 2, 2, 2],
  velocidade: 'normal',
  tempo: 30,
  coringas: true,
  canastraModo: 4,
  trucoModo: 2,
  dominoModo: 2,
  ultima: opcoesValidas(),
  leilao: opcoesLeilao(),
  torneioJogos: ['truco', 'cacheta', 'copas', 'canastra'],
  emTorneio: false,
  juntos: true,
  nomeOnline: '',
};
const STATS_PADRAO = {
  partidas: 0,
  vitorias: 0,
  empates: 0,
  porNivel: { 1: { p: 0, v: 0 }, 2: { p: 0, v: 0 }, 3: { p: 0, v: 0 } },
};
// A Cacheta mantém a chave antiga, para não perder as estatísticas já salvas.
const CHAVE_STATS = { cacheta: 'cacheta.stats', copas: 'copas.stats', canastra: 'canastra.stats', truco: 'truco.stats', domino: 'domino.stats', vinteum: 'vinteum.stats', ultima: 'ultima.stats', leilao: 'leilao.stats' };
const EM_DUPLA = ['canastra', 'truco', 'domino']; // com 4 jogam duplas; nunca terminam empatados

const JOGOS = {
  cacheta: { UI: UICacheta, regras: REGRAS_CACHETA, Partida, criarBot },
  copas: { UI: UICopas, regras: REGRAS_COPAS, Partida: PartidaCopas, criarBot: criarBotCopas },
  canastra: { UI: UICanastra, regras: REGRAS_CANASTRA, Partida: PartidaCanastra, criarBot: criarBotCanastra },
  truco: { UI: UITruco, regras: REGRAS_TRUCO, Partida: PartidaTruco, criarBot: criarBotTruco },
  domino: { UI: UIDomino, regras: REGRAS_DOMINO, Partida: PartidaDomino, criarBot: criarBotDomino },
  vinteum: { UI: UIVinteum, regras: REGRAS_VINTEUM, Partida: PartidaVinteum, criarBot: criarBotVinteum },
  ultima: { UI: UIUltima, regras: REGRAS_ULTIMA, Partida: PartidaUltima, criarBot: criarBotUltima },
  leilao: { UI: UILeilao, regras: REGRAS_LEILAO, Partida: PartidaLeilao, criarBot: criarBotLeilao },
};

const copia = (o) => JSON.parse(JSON.stringify(o));

function ler(chave, padrao) {
  try {
    const salvo = JSON.parse(localStorage.getItem(chave));
    return salvo && typeof salvo === 'object' ? { ...copia(padrao), ...salvo } : copia(padrao);
  } catch {
    return copia(padrao);
  }
}

function gravar(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* armazenamento indisponível */
  }
}

const lerConfig = () => {
  const c = ler(CHAVE_CONFIG, CONFIG_PADRAO);
  if (!Array.isArray(c.humanos) || !c.humanos.length) c.humanos = ['Você'];
  if (!JOGOS[c.jogo]) c.jogo = 'cacheta';
  c.ultima = { ...opcoesValidas(), ...(c.ultima && typeof c.ultima === 'object' ? c.ultima : {}) };
  c.leilao = { ...opcoesLeilao(), ...(c.leilao && typeof c.leilao === 'object' ? c.leilao : {}) };
  c.torneioJogos = (Array.isArray(c.torneioJogos) ? c.torneioJogos : []).filter((j) => JOGOS[j]);
  return c;
};

const raiz = document.getElementById('app');
let idPartida = 0;
let sala = null; // sala online aberta por este aparelho
let convidado = null; // conexão com a sala de um amigo
let mesaAtual = null; // interface da partida na tela (para posicionar os balões)
let social = null; // chat, emojis e sons

// Identifica este aparelho para a sala reconhecer quem está voltando.
const minhaChave = (() => {
  try {
    let c = localStorage.getItem('cartas.chave');
    if (!c) {
      c = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem('cartas.chave', c);
    }
    return c;
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
})();

// --- Ranking: o anfitrião conta o que acontece na sala --------------------------
const coposDe = new Map();
let rodadaDePalpites = null; // { valem: Set de lugares, dados: Map nome -> lugar }

function contarSocial(m) {
  if (m.tipo === 'cerveja') {
    const antes = coposDe.get(m.nome) || 0;
    if (m.pontos > antes) somar(m.nome, 'cervejas', Math.min(1, m.pontos - antes));
    coposDe.set(m.nome, m.pontos);
  } else if (m.tipo === 'palpite') {
    const r = rodadaDePalpites;
    if (r && r.valem.has(m.para) && !r.valem.has(m.assento) && !r.dados.has(m.nome)) r.dados.set(m.nome, m.para);
  } else if (m.tipo === 'duelo' && m.acao === 'venci') somar(m.nome, 'sinucas');
}

function contarEvento(e, nomes) {
  const quem = nomes[e.jogador];
  if (e.tipo === 'bateu' && quem) somar(quem, e.furou ? 'furos' : 'batidas');
  if (e.tipo === 'receita' && quem) somar(quem, 'receitas');
  if (e.tipo === 'truco' && quem) somar(quem, 'trucos');
  if (e.tipo === 'distribuiu') for (const i of e.naturais) if (nomes[i]) somar(nomes[i], 'naturais');
  if (e.tipo === 'decisoes') {
    const valem = new Set();
    for (const [i, d] of Object.entries(e.decisoes)) {
      if (d === 'jogar') valem.add(Number(i));
      else if (nomes[i]) somar(nomes[i], 'corridas');
    }
    rodadaDePalpites = { valem, dados: new Map() };
  }
  if (e.tipo === 'rodadaFim' && rodadaDePalpites) {
    for (const [nome, alvo] of rodadaDePalpites.dados) if (alvo === e.vencedor) somar(nome, 'palpites');
    rodadaDePalpites = null;
  }
}

let ligacaoSocial = null;
function abrirSocial(ligacao, nome) {
  ligacaoSocial = ligacao;
  ligacao.aoSocial = (m) => {
    if (ligacao === sala) contarSocial(m);
    if (social) social.mostrar(m);
  };
  if (social) return; // voltou para a sala: o chat continua de onde estava
  const meuAssento = () => (mesaAtual && !mesaAtual.espectador ? mesaAtual.viewer : null);
  const rectDe = (i) => {
    try {
      return mesaAtual && mesaAtual.rectJogador(i);
    } catch {
      return null;
    }
  };
  // Só pessoas (sem nível de bot), menos eu.
  const alvos = () =>
    mesaAtual && mesaAtual.partida
      ? mesaAtual.partida.jogadores.map((p, i) => ({ assento: i, nome: p.nome })).filter((p) => mesaAtual.niveis[p.assento] === null && p.assento !== meuAssento())
      : [];
  social = new Social({ nome, enviar: enviarSocial, rectDe, alvos, euSou: (i) => i === meuAssento(), aoCerveja: (i, n) => mesaAtual && mesaAtual.marcarCopos(i, n), aoDuelo: (m) => duelo.receber(m) });
  const mostrar = social.mostrar.bind(social);
  social.mostrar = (m) => mostrar(m.meu ? { ...m, assento: meuAssento() } : m);
}

function enviarSocial(m) {
  ligacaoSocial.enviarSocial(m);
  if (ligacaoSocial === sala) contarSocial({ ...m, nome: sala.nome, assento: sala.assento });
}

// Ligações da mesa com o resto do app, iguais para anfitrião e convidado.
function prepararMesa(ui, { online, tempo, fotos = {}, espectador = false }) {
  ui.espectador = espectador;
  ui.online = online;
  ui.tempo = tempo;
  ui.fotos = new Map(Object.entries(fotos).map(([i, f]) => [Number(i), f]));
  ui.aoMinigame = (tipo, pontos) => social && social.mandar({ tipo, pontos });
  ui.aoBeber = (pontos) => social && social.mandar({ tipo: 'cerveja', pontos });
  ui.aoPalpite = (para) => social && social.mandar({ tipo: 'palpite', para });
  duelo.enviar = (m) => social && social.mandar(m);
  mesaAtual = ui;
}

function fecharSocial() {
  if (social) social.fechar();
  social = null;
}

function menu() {
  idPartida++;
  mesaAtual = null;
  if (!sala && !convidado) fecharSocial();
  if (sala) sala.aoMudar = () => sala && sala.enviarLobby();
  mostrarInicio(raiz, {
    sala,
    aoEscolher: (jogo) => {
      gravar(CHAVE_CONFIG, { ...lerConfig(), jogo, emTorneio: false });
      configurar();
    },
    aoTorneio: telaTorneioConfig,
    aoOnline: () => telaOnline(),
    aoVoltarSala: () => telaSala(),
    aoRanking: telaRanking,
    aoAparencia: telaAparencia,
  });
}

function configurar() {
  const guardar = (f) => (cfg) => {
    gravar(CHAVE_CONFIG, { ...lerConfig(), ...cfg });
    f(cfg);
  };
  mostrarMenu(raiz, {
    config: lerConfig(),
    statsDe: (jogo) => ler(CHAVE_STATS[jogo], STATS_PADRAO),
    nomesBots: NOMES_BOTS,
    regrasDe: (jogo) => JOGOS[jogo].regras,
    sala: sala ? { codigo: sala.codigo, amigos: sala.ativos().length, jogam: quemJoga(lerConfig()).length } : null,
    aoJogar: guardar((cfg) => jogar(cfg)),
    aoOnline: guardar(() => telaOnline()),
    aoVoltarSala: guardar(() => telaSala()),
    aoVoltar: guardar(menu),
  });
}

// Lugares das pessoas na mesa. Nos jogos em dupla, 2 pessoas podem ser parceiras (0 e 2).
function lugaresDasPessoas(cfg, h, total) {
  if ((EM_DUPLA.includes(cfg.jogo) || emDuplas(cfg)) && total === 4 && h === 2 && cfg.juntos) return [0, 2];
  return Array.from({ length: h }, (_, i) => i);
}

// Quem joga e quem assiste, na ordem da sala. null é o anfitrião.
// Quem pediu para olhar, ou não coube na mesa, vai para a plateia.
function quemJoga(cfg) {
  const querem = [null, ...sala.ativos()].filter((c) => !(c ? c.assiste : sala.assiste));
  return querem.slice(0, cfg.emTorneio ? 4 : maxNaMesa(cfg));
}
const pessoaDaSala = (c) => (c ? { nome: c.nome, convidado: c, chave: c.chave } : { nome: sala.nome, local: true });

// Monta os lugares de uma partida avulsa.
// Lugar: { nome, nivel (null = pessoa), convidado?, local? }
function montarLugares(cfg, online) {
  const pessoas = online
    ? quemJoga(cfg).map(pessoaDaSala)
    : cfg.humanos.map((n, i) => ({ nome: String(n || '').trim() || `Jogador ${i + 1}`, local: true }));
  const total = totalDeJogadores(cfg, pessoas.length);
  const onde = lugaresDasPessoas(cfg, pessoas.length, total);
  let b = 0;
  return Array.from({ length: total }, (_, i) => {
    const k = onde.indexOf(i);
    if (k >= 0) return { ...pessoas[k], nivel: null };
    const nivel = cfg.mesmoNivel ? cfg.nivelTodos : cfg.niveis[b] || 2;
    return { nome: NOMES_BOTS[b++], nivel };
  });
}

// Joga uma partida até o fim. Devolve null se ela foi abandonada, ou
// { ui, partida, vencedores, saidas, meuId }.
async function disputar(cfg, lugares, { online = false, opcoes = {}, torneio = false, aoSair }) {
  const meuId = ++idPartida;
  const def = JOGOS[cfg.jogo];
  const escala = cfg.velocidade === 'rapida' ? 0.5 : 1;
  const niveis = lugares.map((l) => l.nivel);
  const locais = lugares.flatMap((l, i) => (l.local ? [i] : []));
  const fotos = {};
  if (online) {
    lugares.forEach((l, i) => {
      const f = l.local ? sala.foto : l.convidado ? l.convidado.foto : '';
      if (f) fotos[i] = f;
    });
  }
  const ui = new def.UI(raiz);
  const soOlho = !locais.length; // o anfitrião está na plateia da própria sala
  prepararMesa(ui, { online, tempo: cfg.tempo, fotos, espectador: soOlho });
  if (online) sala.assento = soOlho ? null : locais[0];
  const remotos = [];
  const jogadores = lugares.map((l, i) => {
    let agente;
    if (l.local) agente = ui.criarAgenteHumano(i);
    else if (l.convidado) {
      agente = new AgenteRemoto(
        l.convidado,
        i,
        () => def.criarBot(2, { escalaTempo: escala }),
        () => ui.toast && ui.toast(`${l.nome} caiu; um bot segura o lugar`, 2200)
      );
      remotos.push(agente);
    } else {
      // A velocidade muda o ritmo das jogadas; o tempo de reação para furar é sempre o mesmo.
      agente = def.criarBot(l.nivel || 2, { escalaTempo: escala });
    }
    return { nome: l.nome, agente };
  });
  // O ranking conta partidas com duas pessoas ou mais.
  const gente = lugares.filter((l) => l.nivel === null).length > 1;
  const nomes = lugares.map((l) => (gente && l.nivel === null ? l.nome : null));
  const saidas = []; // Cacheta: quem foi eliminado, na ordem
  // Plateia: recebe tudo, mas a partida nunca espera por ela.
  const plateia = new Set();
  const paraPlateia = (msg) => {
    for (const c of plateia) {
      if (c.removido) plateia.delete(c);
      else {
        try {
          c.conn.send(msg);
        } catch {
          plateia.delete(c);
        }
      }
    }
  };
  const partida = new def.Partida({
    jogadores,
    opcoes: { ...(cfg.jogo === 'cacheta' ? { coringas: cfg.coringas !== false } : {}), ...(cfg.jogo === 'ultima' ? cfg.ultima : cfg.jogo === 'leilao' ? cfg.leilao : {}), ...opcoes },
    aoEvento: (e, p) => {
      if (gente) contarEvento(e, nomes);
      if (e.tipo === 'rodadaFim' && e.eliminados.length) saidas.push(e.eliminados.slice());
      if (plateia.size) paraPlateia({ t: 'evento', n: 0, e, s: retratoPlateia(p) });
      return Promise.all([ui.onEvento(e, p), ...remotos.map((r) => r.evento(e, p))]);
    },
  });
  const comecarRemoto = (r) =>
    r.enviar({ t: 'inicio', jogo: cfg.jogo, assento: r.assento, niveis, escala, tempo: cfg.tempo, fotos, s: retrato(partida, r.assento) });
  for (const r of remotos) {
    r.aoVoltar = (x) => {
      comecarRemoto(x);
      ui.toast && ui.toast(`${x.nome} voltou`, 1800);
    };
    comecarRemoto(r);
  }
  const receberPlateia = (c) => {
    c.assistindo = true;
    plateia.add(c);
    const s = retratoPlateia(partida);
    c.conn.send({ t: 'inicio', plateia: true, jogo: cfg.jogo, assento: 0, niveis, escala, tempo: 0, fotos, s });
  };
  if (online) {
    for (const c of sala.ativos()) if (!remotos.some((r) => r.c === c)) receberPlateia(c);
    sala.palco = (c) => {
      receberPlateia(c);
      ui.toast && ui.toast(`${c.nome} chegou na plateia`, 1800);
    };
  }
  const encerrarRemotos = (msg) => {
    paraPlateia(typeof msg === 'function' ? { ...msg({ assento: 0 }), s: retratoPlateia(partida) } : msg);
    for (const c of plateia) c.assistindo = false;
    plateia.clear();
    if (sala) sala.palco = null;
    for (const r of remotos) {
      if (!r.substituto) r.enviar(typeof msg === 'function' ? msg(r) : msg);
      r.encerrar();
    }
    if (sala) sala.remotos = [];
  };
  if (online) sala.remotos = remotos;
  ui.iniciarMesa(partida, {
    humanos: soOlho ? [0] : locais,
    niveis,
    escala,
    aoSair: () => {
      encerrarRemotos({ t: 'cancelada' });
      aoSair();
    },
  });

  let vencedores = null;
  try {
    vencedores = await partida.jogar();
  } catch (err) {
    if (meuId !== idPartida || err instanceof Cancelada) return null;
    if (!(err instanceof FimDosHumanos)) {
      console.error(err);
      encerrarRemotos({ t: 'cancelada' });
      alert('Erro inesperado: ' + err.message);
      menu();
      return null;
    }
  }
  if (meuId !== idPartida) return null;
  encerrarRemotos((r) => ({ t: 'fim', vencedores, torneio, s: retrato(partida, r.assento) }));
  if (gente) {
    nomes.forEach((n, i) => {
      if (!n) return;
      somar(n, 'partidas');
      if (vencedores && vencedores.includes(i)) somar(n, 'vitorias');
    });
  }
  return { ui, partida, vencedores, saidas, meuId };
}

async function jogar(cfg, online = false) {
  const lugares = montarLugares(cfg, online);
  const r = await disputar(cfg, lugares, { online, aoSair: () => (online ? telaSala() : menu()) });
  if (!r) return;
  const { ui, partida, vencedores, meuId } = r;

  // Estatísticas só contam partidas de uma pessoa contra bots, fora do online.
  let stats = null;
  const eu = lugares.findIndex((l) => l.local);
  const bots = lugares.filter((l) => l.nivel);
  if (!online && lugares.length - bots.length === 1) {
    const chave = CHAVE_STATS[cfg.jogo];
    stats = ler(chave, STATS_PADRAO);
    const nivelMax = Math.max(...bots.map((l) => l.nivel));
    stats.porNivel[nivelMax] = stats.porNivel[nivelMax] || { p: 0, v: 0 };
    stats.partidas++;
    stats.porNivel[nivelMax].p++;
    const ganhou = vencedores && vencedores.includes(eu);
    const empate = ganhou && !EM_DUPLA.includes(cfg.jogo) && !emDuplas(cfg) && vencedores.length > 1;
    if (ganhou && !empate) {
      stats.vitorias++;
      stats.porNivel[nivelMax].v++;
    }
    if (empate) stats.empates++;
    gravar(chave, stats);
  }

  const escolha = await ui.mostrarFim({ partida, vencedores, stats });
  if (meuId !== idPartida) return;
  if (online) {
    if (escolha === 'novamente') telaSala();
    else menu();
  } else if (escolha === 'novamente') jogar(cfg);
  else menu();
}

// ---------------------------------------------------------------------------
// Torneio: 4 participantes, vários jogos seguidos, pontos por colocação
// ---------------------------------------------------------------------------
const PONTOS_COLOCACAO = [5, 3, 2, 1];
// Partidas mais curtas, para o torneio caber numa noite.
const OPCOES_TORNEIO = { cacheta: { pontosIniciais: 6 }, copas: { limite: 50 }, canastra: { meta: 1500 }, truco: {}, domino: { meta: 4 }, vinteum: { rodadas: 6 }, ultima: { vitorias: 1, duplas: false }, leilao: { rodadas: 8 } };

// Pontos de cada lugar pelo resultado da partida.
export function pontosDaPartida(jogo, partida, vencedores, saidas) {
  const n = partida.jogadores.length;
  if (EM_DUPLA.includes(jogo)) return partida.jogadores.map((_, i) => (vencedores.includes(i) ? 4 : 1));
  let grupos;
  if (jogo === 'vinteum' || jogo === 'ultima' || jogo === 'leilao') grupos = partida.colocacao();
  else if (jogo === 'copas') {
    const valores = [...new Set(partida.jogadores.map((p) => p.pontos))].sort((a, b) => a - b);
    grupos = valores.map((v) => partida.jogadores.filter((p) => p.pontos === v).map((p) => p.indice));
  } else {
    // Cacheta: vencedor, quem ainda estava vivo (por pontos) e os eliminados de trás para a frente.
    const ja = new Set(vencedores || []);
    grupos = ja.size ? [[...ja]] : [];
    const vivos = partida.jogadores.filter((p) => !p.eliminado && !ja.has(p.indice)).sort((a, b) => b.pontos - a.pontos);
    for (const p of vivos) grupos.push([p.indice]);
    for (const s of saidas.slice().reverse()) {
      const g = s.filter((i) => !ja.has(i));
      if (g.length) grupos.push(g);
    }
  }
  const pts = Array(n).fill(0);
  let pos = 0;
  for (const g of grupos) {
    for (const i of g) pts[i] = PONTOS_COLOCACAO[pos] || 0;
    pos += g.length;
  }
  return pts;
}

function telaTorneioConfig() {
  const cfg = lerConfig();
  if (cfg.torneioJogos.length < 2) cfg.torneioJogos = ['truco', 'cacheta', 'copas', 'canastra'];
  let humanos = cfg.humanos.slice(0, 4);
  const desenhar = () => {
    const h = humanos.length;
    const seg = (grupo, valores, atual) =>
      `<div class="segmentos" data-grupo="${grupo}">${valores.map(([v, r]) => `<button data-v="${v}" class="${String(v) === String(atual) ? 'ativo' : ''}">${r}</button>`).join('')}</div>`;
    const $ = tela(`
      <header class="cabeca"><button class="icone" id="voltar" aria-label="Voltar ao cardápio">‹</button><h1>Torneio</h1><span class="icone vago"></span></header>
      <section class="cartao">
        <h2>Jogos, na ordem</h2>
        <div class="escolha-jogos">${Object.entries(NOMES_JOGO)
          .map(([id, n]) => {
            const k = cfg.torneioJogos.indexOf(id);
            return `<button data-j="${id}" class="${k >= 0 ? 'ativo' : ''}"><b>${k >= 0 ? k + 1 : '+'}</b>${n}</button>`;
          })
          .join('')}</div>
        <p class="dica">Quatro participantes jogam versões curtas de cada jogo. Em Copas, na Cacheta, no 21, no Última! e no Leilão, o 1º ganha 5 pontos, depois 3, 2 e 1. No Truco, na Canastra e no Dominó, cada um da dupla vencedora ganha 4, e os outros 1. As duplas mudam a cada jogo.</p>
        ${
          sala
            ? ''
            : `<h2>Pessoas</h2>${seg('humanos', [[1, 1], [2, 2], [3, 3], [4, 4]], h)}
        ${h > 1 ? `<div class="nomes">${humanos.map((n, i) => `<input class="campo" data-humano="${i}" maxlength="12" value="${esc(n)}" placeholder="Jogador ${i + 1}">`).join('')}</div>` : ''}`
        }
        <h2>Nível dos bots</h2>${seg('nivelTodos', [[1, 'Fácil'], [2, 'Médio'], [3, 'Difícil']], cfg.nivelTodos)}
      </section>
      <button class="botao principal grande" id="ir" ${cfg.torneioJogos.length < 2 ? 'disabled' : ''}>${sala ? 'Usar na sala' : 'Começar torneio'}</button>`);
    raiz.querySelectorAll('[data-j]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.j;
        cfg.torneioJogos = cfg.torneioJogos.includes(id) ? cfg.torneioJogos.filter((x) => x !== id) : [...cfg.torneioJogos, id];
        desenhar();
      })
    );
    raiz.querySelectorAll('.segmentos').forEach((el) =>
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        const v = Number(b.dataset.v);
        if (el.dataset.grupo === 'nivelTodos') cfg.nivelTodos = v;
        else {
          humanos = humanos.slice(0, v);
          if (v > 1 && humanos[0] === 'Você') humanos[0] = 'Jogador 1';
          if (v === 1 && humanos[0] === 'Jogador 1') humanos[0] = 'Você';
          while (humanos.length < v) humanos.push(`Jogador ${humanos.length + 1}`);
        }
        desenhar();
      })
    );
    raiz.querySelectorAll('[data-humano]').forEach((i) => i.addEventListener('input', () => (humanos[Number(i.dataset.humano)] = i.value)));
    $('#voltar').addEventListener('click', menu);
    $('#ir').addEventListener('click', () => {
      gravar(CHAVE_CONFIG, { ...lerConfig(), torneioJogos: cfg.torneioJogos, nivelTodos: cfg.nivelTodos, humanos, emTorneio: !!sala });
      if (sala) telaSala();
      else torneio(lerConfig(), false);
    });
  };
  desenhar();
}

async function torneio(cfg, online) {
  const pessoas = online
    ? quemJoga({ ...cfg, emTorneio: true }).map((c) => (c ? { nome: c.nome, chave: c.chave } : pessoaDaSala(null)))
    : cfg.humanos.map((n, i) => ({ nome: String(n || '').trim() || `Jogador ${i + 1}`, local: true }));
  const gente = pessoas.length > 1;
  const part = pessoas.slice(0, 4).map((p) => ({ ...p, nivel: null, pontos: 0, ultimo: null }));
  for (let b = 0; part.length < 4; b++) part.push({ nome: NOMES_BOTS[b], nivel: cfg.nivelTodos, pontos: 0, ultimo: null });
  const jogos = cfg.torneioJogos.slice();
  const sair = () => (online ? telaSala() : menu());

  for (let k = 0; k < jogos.length; k++) {
    if (!(await telaPlacarTorneio(part, jogos, k, online))) return sair();
    // Cada jogo muda a ordem dos lugares, e com ela as duplas.
    const ordem = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 1, 3, 2], [0, 3, 2, 1]][k % 4];
    const lugares = ordem.map((q) => {
      const p = part[q];
      const c = p.chave && online ? sala.ativos().find((x) => x.chave === p.chave) : null;
      // Quem caiu entre um jogo e outro fica com um bot no lugar até o próximo.
      return p.chave ? { nome: p.nome, nivel: c ? null : 2, convidado: c || undefined } : { nome: p.nome, nivel: p.nivel, local: p.local };
    });
    const c = { ...cfg, jogo: jogos[k], coringas: true };
    const r = await disputar(c, lugares, { online, opcoes: OPCOES_TORNEIO[jogos[k]], torneio: true, aoSair: sair });
    if (!r) return;
    const pts = pontosDaPartida(jogos[k], r.partida, r.vencedores, r.saidas);
    ordem.forEach((q, i) => {
      part[q].ultimo = pts[i];
      part[q].pontos += pts[i];
    });
  }
  const max = Math.max(...part.map((p) => p.pontos));
  if (gente) for (const p of part) if (p.pontos === max && p.nivel === null) somar(p.nome, 'torneios');
  await telaPlacarTorneio(part, jogos, jogos.length, online);
  sair();
}

function htmlPlacarTorneio(d) {
  const fim = d.etapa >= d.jogos.length;
  const ord = d.linhas.slice().sort((a, b) => b.pontos - a.pontos);
  const campeoes = ord.filter((l) => l.pontos === ord[0].pontos).map((l) => esc(l.nome));
  return `
    <div class="logo"><h1>${fim ? (campeoes.length > 1 ? `Empate: ${campeoes.join(' e ')}` : `${campeoes[0]} é campeão!`) : 'Torneio'}</h1></div>
    <ol class="trilha">${d.jogos.map((j, k) => `<li class="${k < d.etapa ? 'feito' : k === d.etapa ? 'agora' : ''}">${NOMES_JOGO[j] || ''}</li>`).join('')}</ol>
    <section class="papel papel-torneio">${ord
      .map((l) => `<div class="linha-placar"><span class="nome">${esc(l.nome)}</span><span class="pts">${l.ultimo === null ? '' : `<small class="lapis">+${l.ultimo}</small> `}<b>${l.pontos}</b></span></div>`)
      .join('')}</section>`;
}

// Mostra o placar entre os jogos. Devolve true para seguir, false para sair.
function telaPlacarTorneio(part, jogos, etapa, online) {
  const d = { jogos, etapa, linhas: part.map((p) => ({ nome: p.nome, pontos: p.pontos, ultimo: p.ultimo })) };
  const fim = etapa >= jogos.length;
  return new Promise((resolve) => {
    const $ = tela(`${htmlPlacarTorneio(d)}
      <button class="botao principal grande" id="seguir">${fim ? 'Fechar' : `Jogar ${NOMES_JOGO[jogos[etapa]]}`}</button>
      ${fim ? '' : '<button class="botao" id="desistir">Sair do torneio</button>'}`);
    if (online) {
      const avisar = () => sala && sala.ativos().forEach((c) => c.conn.send({ t: 'torneio', d }));
      avisar();
      sala.aoMudar = avisar; // quem volta entre um jogo e outro também vê
    }
    const feito = (v) => {
      if (sala) sala.aoMudar = () => {};
      resolve(v);
    };
    $('#seguir').addEventListener('click', () => feito(true));
    $('#desistir')?.addEventListener('click', () => confirm('Sair do torneio?') && feito(false));
  });
}

// ---------------------------------------------------------------------------
// Ranking e aparência
// ---------------------------------------------------------------------------
function telaRanking() {
  const $ = tela(`
    <header class="cabeca"><button class="icone" id="voltar" aria-label="Voltar ao cardápio">‹</button><h1>Ranking</h1><span class="icone vago"></span></header>
    <section class="cartao">${htmlRanking(lerRanking())}</section>
    <p class="dica centro-texto">Fica guardado neste aparelho. No online, vale o de quem cria a sala.</p>
    <button class="botao" id="zerar">Apagar o ranking</button>`);
  $('#voltar').addEventListener('click', menu);
  $('#zerar').addEventListener('click', () => {
    if (!confirm('Apagar o ranking de todo mundo?')) return;
    apagarRanking();
    telaRanking();
  });
}

function telaAparencia() {
  const a = arte.lerAparencia();
  const cfg = lerConfig();
  const $ = tela(`
    <header class="cabeca"><button class="icone" id="voltar" aria-label="Voltar ao cardápio">‹</button><h1>Aparência</h1><span class="icone vago"></span></header>
    <section class="cartao">
      <h2>Cenário</h2>
      <div class="segmentos" data-campo="cenario">${Object.entries(arte.CENARIOS).map(([id, n]) => `<button data-v="${id}" class="${a.cenario === id ? 'ativo' : ''}">${n}</button>`).join('')}</div>
      <h2>Pano da mesa</h2>
      <div class="amostras" data-campo="mesa">${Object.entries(arte.MESAS).map(([id, m]) => `<button data-v="${id}" class="${a.mesa === id ? 'ativo' : ''}" style="--c:${m.cores[1]}" aria-label="${m.nome}" title="${m.nome}"></button>`).join('')}</div>
      <h2>Verso das cartas</h2>
      <div class="amostras versos" data-campo="verso">${Object.keys(arte.VERSOS).map((id) => `<button data-v="${id}" class="${a.verso === id ? 'ativo' : ''}" aria-label="${arte.VERSOS[id].nome}" title="${arte.VERSOS[id].nome}"></button>`).join('')}</div>
      <h2>Sua foto no online</h2>
      <div class="linha-foto">${arte.avatar(cfg.nomeOnline || 'Você', a.foto)}
        <button class="botao" id="foto">${a.foto ? 'Trocar foto' : 'Escolher foto'}</button>
        ${a.foto ? '<button class="botao" id="sem-foto">Tirar</button>' : ''}</div>
      <input type="file" accept="image/*" id="arq-foto" hidden>
      <p class="dica">Aparece no seu lugar da mesa para quem estiver na sala.</p>
      <p class="erro" id="erro"></p>
    </section>`);
  raiz.querySelectorAll('.versos button').forEach((b) => (b.style.backgroundImage = arte.amostraVerso(b.dataset.v)));
  raiz.querySelectorAll('[data-campo]').forEach((el) =>
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      arte.salvarAparencia({ [el.dataset.campo]: b.dataset.v });
      el.querySelectorAll('button').forEach((x) => x.classList.toggle('ativo', x === b));
    })
  );
  const usarFoto = (foto) => {
    arte.salvarAparencia({ foto });
    if (sala) sala.foto = foto;
    telaAparencia();
  };
  $('#voltar').addEventListener('click', menu);
  $('#foto').addEventListener('click', () => $('#arq-foto').click());
  $('#sem-foto')?.addEventListener('click', () => usarFoto(''));
  $('#arq-foto').addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try {
      usarFoto(await arte.prepararFoto(f));
    } catch {
      $('#erro').textContent = 'Não consegui abrir essa imagem. Tente JPG ou PNG.';
    }
  });
}

// ---------------------------------------------------------------------------
// Telas do online
// ---------------------------------------------------------------------------
function tela(html) {
  desativarMesas();
  idPartida++;
  mesaAtual = null;
  if (sala) sala.assento = null;
  if (!sala && !convidado) fecharSocial();
  raiz.innerHTML = `<div class="tela menu"><div class="menu-conteudo">${html}</div><div id="camada"></div></div>`;
  return (sel) => raiz.querySelector(sel);
}

const CHAVE_SALA = 'cartas.ultimaSala';
const ultimaSala = () => {
  const u = ler(CHAVE_SALA, {});
  return u.codigo && Date.now() - u.t < 3 * 3600e3 ? u.codigo : '';
};

function telaOnline(codigoInicial = '', erro = '') {
  const cfg = lerConfig();
  codigoInicial = codigoInicial || ultimaSala();
  const $ = tela(`
    <header class="cabeca"><button class="icone" id="voltar" aria-label="Voltar ao cardápio">‹</button><h1>Online</h1><span class="icone vago"></span></header>
    <section class="cartao">
      <h2>Seu nome</h2>
      <input class="campo largo" id="nome" maxlength="12" value="${esc(cfg.nomeOnline || '')}" placeholder="Como os amigos vão te ver">
    </section>
    <section class="cartao">
      <h2>Criar uma sala</h2>
      <p class="dica">Você escolhe o jogo e convida os amigos com um código.</p>
      <button class="botao principal grande largo" id="criar">Criar sala</button>
    </section>
    <section class="cartao">
      <h2>Entrar na sala de um amigo</h2>
      <div class="linha-entrar">
        <input class="campo codigo" id="codigo" maxlength="5" value="${esc(codigoInicial)}" placeholder="CÓDIGO" autocapitalize="characters">
        <button class="botao principal" id="entrar">Entrar</button>
      </div>
    </section>
    <p class="erro" id="erro">${esc(erro)}</p>`);
  const nome = () => {
    const n = $('#nome').value.trim().slice(0, 12);
    const c = lerConfig();
    c.nomeOnline = n;
    gravar(CHAVE_CONFIG, c);
    return n;
  };
  const ocupado = (sim, texto = '') => {
    $('#criar').disabled = sim;
    $('#entrar').disabled = sim;
    $('#erro').textContent = texto;
  };
  $('#voltar').addEventListener('click', menu);
  $('#criar').addEventListener('click', async () => {
    const n = nome();
    if (!n) return ocupado(false, 'Digite seu nome.');
    ocupado(true, 'Criando sala…');
    try {
      sala = new Sala(n);
      sala.foto = arte.lerAparencia().foto;
      const s = sala;
      Object.defineProperty(s, 'lobbyExtra', { get: () => ({ ranking: lerRanking() }) });
      await sala.abrir();
      abrirSocial(sala, n);
      telaSala();
    } catch (err) {
      sala = null;
      ocupado(false, err.message);
    }
  });
  $('#entrar').addEventListener('click', async () => {
    const n = nome();
    const codigo = $('#codigo').value.trim().toUpperCase();
    if (!n) return ocupado(false, 'Digite seu nome.');
    if (codigo.length !== 5) return ocupado(false, 'O código tem 5 letras.');
    ocupado(true, 'Conectando…');
    try {
      convidado = novoConvidado(n, codigo);
      await convidado.entrar(codigo);
      gravar(CHAVE_SALA, { codigo, t: Date.now() });
      abrirSocial(convidado, n);
      if (!jogoConvidado) telaEspera({ pessoas: [] });
    } catch (err) {
      if (convidado) convidado.sair();
      convidado = null;
      ocupado(false, err.message);
    }
  });
}

function resumoDoJogo(cfg, h) {
  if (cfg.emTorneio) return `Torneio: ${cfg.torneioJogos.map((j) => NOMES_JOGO[j]).join(', ')}`;
  const nBots = botsDaPartida(cfg, h);
  const partes = [NOMES_JOGO[cfg.jogo]];
  if (FORMATO[cfg.jogo]) partes.push({ 2: '1 contra 1', 3: '3 jogadores', 4: 'duplas' }[cfg[FORMATO[cfg.jogo]]]);
  if (cfg.jogo === 'ultima') partes.push(MODOS[cfg.ultima.modo].nome.toLowerCase(), ...(emDuplas(cfg) ? ['duplas'] : []));
  partes.push(nBots ? `${nBots} ${nBots === 1 ? 'bot' : 'bots'}` : 'sem bots');
  if (cfg.jogo === 'cacheta') partes.push(cfg.coringas ? 'com coringa' : 'sem coringa');
  return partes.join(', ');
}

function telaSala() {
  if (!sala) return menu();
  const cfg = lerConfig();
  const link = `${location.origin}${location.pathname}?sala=${sala.codigo}`;
  const desenhar = () => {
    const amigos = sala.ativos();
    const jogam = quemJoga(cfg);
    const h = jogam.length;
    const problema = h ? '' : 'Alguém precisa jogar.';
    sala.jogam = jogam;
    const cheia = [null, ...amigos].filter((c) => !(c ? c.assiste : sala.assiste) && !jogam.includes(c));
    const botaoLugar = (c, k) => {
      const olha = c ? c.assiste : sala.assiste;
      const rotulo = jogam.includes(c) ? 'Joga' : olha ? 'Assiste' : 'Assiste (não coube)';
      return `<button class="lugar ${jogam.includes(c) ? 'joga' : ''}" data-lugar="${k}" aria-pressed="${!olha}">${rotulo}</button>`;
    };
    const resumo = resumoDoJogo(cfg, h);
    sala.enviarLobby(resumo);
    const $ = tela(`
      <div class="logo"><h1>Sala</h1></div>
      <section class="cartao centro-texto">
        <h2>Código</h2>
        <div class="codigo-grande">${sala.codigo}</div>
        <div class="linha-botoes">
          <button class="botao" id="copiar">Copiar link</button>
          ${navigator.share ? '<button class="botao" id="compartilhar">Compartilhar</button>' : ''}
        </div>
      </section>
      <section class="cartao">
        <h2>Na sala</h2>
        <ul class="lista-sala">
          <li>${arte.avatar(sala.nome, sala.foto)}<b>${esc(sala.nome)}</b> <span class="tag">você</span>${botaoLugar(null, -1)}</li>
          ${amigos.map((c, k) => `<li>${arte.avatar(c.nome, c.foto)}<span class="nome">${esc(c.nome)}</span>${botaoLugar(c, k)}</li>`).join('')}
        </ul>
        <p class="dica">${!amigos.length ? 'Esperando amigos entrarem…' : cheia.length ? `Na mesa cabem ${jogam.length}. Toque em "Joga" para alguém dar o lugar, ou mude o formato.` : 'Toque em "Joga" para alguém só assistir.'}</p>
      </section>
      <section class="cartao">
        <h2>Jogo</h2>
        <p class="resumo-jogo">${esc(resumo)}</p>
        <button class="botao" id="mudar">Mudar jogo e opções</button>
      </section>
      <details class="cartao"><summary>Ranking do grupo</summary>${htmlRanking(lerRanking())}</details>
      <p class="erro">${esc(problema || '')}</p>
      <button class="botao principal grande" id="comecar" ${problema ? 'disabled' : ''}>Começar</button>
      <button class="botao" id="fechar">Fechar sala</button>`);
    raiz.querySelectorAll('[data-lugar]').forEach((b) =>
      b.addEventListener('click', () => {
        const c = Number(b.dataset.lugar) < 0 ? null : amigos[Number(b.dataset.lugar)];
        if (c) {
          c.assiste = !c.assiste;
          sala.escolhas.set(c.chave, c.assiste);
        } else sala.assiste = !sala.assiste;
        desenhar();
      })
    );
    $('#copiar').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(link);
        $('#copiar').textContent = 'Copiado!';
      } catch {
        prompt('Copie o link:', link);
      }
    });
    const comp = $('#compartilhar');
    if (comp) comp.addEventListener('click', () => navigator.share({ title: 'Cartas', text: `Entra na minha sala: ${sala.codigo}`, url: link }).catch(() => {}));
    $('#mudar').addEventListener('click', menu);
    $('#fechar').addEventListener('click', () => {
      if (!confirm('Fechar a sala? Os amigos serão desconectados.')) return;
      sala.fechar();
      sala = null;
      menu();
    });
    $('#comecar').addEventListener('click', () => {
      sala.aoMudar = () => {};
      const c = lerConfig();
      if (c.emTorneio) torneio(c, true);
      else jogar(c, true);
    });
  };
  sala.aoMudar = desenhar;
  desenhar();
}

// --- Convidado ----------------------------------------------------------------
let jogoConvidado = null; // { ui, espelho, agente, abortos }

function telaEspera({ pessoas = [], resumo = '', ranking = null, assiste = false }) {
  jogoConvidado = null;
  const lista = Array.isArray(pessoas) ? pessoas : [];
  const $ = tela(`
    <div class="logo"><h1>Sala</h1></div>
    <section class="cartao">
      <h2>Na sala</h2>
      <ul class="lista-sala">${lista.map((p, i) => `<li>${arte.avatar(p.nome, p.foto)}${esc(p.nome)}${i === 0 ? ' <span class="tag">criou a sala</span>' : ''}<span class="lugar ${p.joga === false ? '' : 'joga'}">${p.joga === false ? 'Assiste' : 'Joga'}</span></li>`).join('') || '<li>Conectando…</li>'}</ul>
      ${resumo ? `<p class="resumo-jogo">${esc(resumo)}</p>` : ''}
      <p class="dica">Esperando o anfitrião começar…</p>
    </section>
    ${ranking ? `<details class="cartao"><summary>Ranking do grupo</summary>${htmlRanking(ranking)}</details>` : ''}
    ${lista.length ? `<button class="botao" id="trocar">${assiste ? 'Quero jogar' : 'Prefiro só assistir'}</button>` : ''}
    <button class="botao" id="sair">Sair da sala</button>`);
  $('#trocar')?.addEventListener('click', () => convidado && convidado.enviar({ t: 'assistir', v: !assiste }));
  $('#sair').addEventListener('click', sairDaSala);
}

function sairDaSala() {
  if (convidado) convidado.sair();
  convidado = null;
  jogoConvidado = null;
  menu();
}

function novoConvidado(nome, codigo) {
  const c = new Convidado(nome, { foto: arte.lerAparencia().foto, chave: minhaChave });
  c.codigo = codigo;
  ligarConvidado(c);
  return c;
}

// Caiu a conexão: tenta voltar sozinho para o mesmo lugar por até 3 minutos.
async function reconectar(velho) {
  let desistiu = false;
  const aviso = document.createElement('div');
  aviso.className = 'reconectando';
  aviso.innerHTML = '<div class="caixa"><h2>Reconectando…</h2><p>Um bot segura o seu lugar enquanto isso.</p><button class="botao">Sair da sala</button></div>';
  document.body.appendChild(aviso);
  aviso.querySelector('button').addEventListener('click', () => (desistiu = true));
  const fim = Date.now() + 180000;
  for (let k = 0; !desistiu && Date.now() < fim; k++) {
    const c = novoConvidado(velho.nome, velho.codigo);
    c.aoPrimeira = () => {
      // A primeira mensagem diz onde a sala está; a tela antiga não vale mais.
      if (jogoConvidado) jogoConvidado.ui.cancelar();
      jogoConvidado = null;
    };
    try {
      convidado = c;
      await c.entrar(velho.codigo);
      abrirSocial(c, c.nome);
      gravar(CHAVE_SALA, { codigo: c.codigo, t: Date.now() });
      aviso.remove();
      return;
    } catch {
      c.sair();
      await new Promise((r) => setTimeout(r, Math.min(5000, 800 + k * 900)));
    }
  }
  aviso.remove();
  convidado = null;
  if (jogoConvidado) jogoConvidado.ui.cancelar();
  jogoConvidado = null;
  if (desistiu) menu();
  else telaOnline(velho.codigo, 'Não consegui voltar para a sala.');
}

// A plateia mostra os eventos em fila. Se atrasar, acelera até alcançar a mesa.
function assistir(j, passo) {
  j.espera++;
  j.fila = j.fila.then(async () => {
    j.espera--;
    const atrasada = j.espera > 3;
    j.ui.escala = atrasada ? 0 : j.escala;
    j.ui.escalaAnim = atrasada ? 0.08 : Math.max(0.6, j.escala);
    if (jogoConvidado === j) await passo();
  });
  return j.fila;
}

async function mostrarEvento(j, msg) {
  j.espelho.atualizar(msg.s);
  try {
    await j.ui.onEvento(msg.e, j.espelho);
  } catch {
    /* a tela pode ter sido fechada */
  }
}

function ligarConvidado(c) {
  let ultimoLobby = {};
  c.aoCair = () => {
    if (convidado === c) reconectar(c);
  };
  const encerrar = (texto, esquecer = false) => {
    c.sair();
    convidado = null;
    if (jogoConvidado) jogoConvidado.ui.cancelar();
    jogoConvidado = null;
    if (esquecer) gravar(CHAVE_SALA, {});
    telaOnline('', texto);
  };
  c.aoMensagem = async (msg) => {
    if (convidado !== c || !msg) return;
    if (c.aoPrimeira) {
      c.aoPrimeira();
      c.aoPrimeira = null;
    }
    switch (msg.t) {
      case 'lobby':
        ultimoLobby = msg;
        if (!jogoConvidado) telaEspera(msg);
        break;
      case 'cheia':
        encerrar('A sala está cheia.');
        break;
      case 'versao':
        encerrar('Vocês estão em versões diferentes. Feche e abra o app nos dois aparelhos.');
        break;
      case 'fechou':
        encerrar('O anfitrião fechou a sala.', true);
        break;
      case 'torneio': {
        if (!msg.d || !Array.isArray(msg.d.linhas) || !Array.isArray(msg.d.jogos)) return;
        if (jogoConvidado) jogoConvidado.ui.cancelar();
        jogoConvidado = null;
        const $ = tela(`${htmlPlacarTorneio(msg.d)}<p class="dica centro-texto">Esperando o anfitrião…</p><button class="botao" id="sair">Sair da sala</button>`);
        $('#sair').addEventListener('click', sairDaSala);
        break;
      }
      case 'inicio':
        iniciarComoConvidado(c, msg);
        break;
      case 'evento': {
        const j = jogoConvidado;
        if (!j) return c.enviar({ t: 'ack', n: msg.n });
        if (j.fila) return assistir(j, () => mostrarEvento(j, msg));
        j.espelho.atualizar(msg.s);
        try {
          await j.ui.onEvento(msg.e, j.espelho);
        } catch {
          /* a tela pode ter sido fechada; segue confirmando */
        }
        c.enviar({ t: 'ack', n: msg.n });
        break;
      }
      case 'pedido': {
        const j = jogoConvidado;
        if (!j) return;
        j.espelho.atualizar({ visao: msg.v, vencedores: null });
        const ctrl = new AbortController();
        j.abortos.set(msg.n, ctrl);
        try {
          const valor = await j.agente[msg.metodo](msg.v, ctrl.signal);
          c.enviar({ t: 'resposta', n: msg.n, valor });
        } catch {
          /* saiu da partida */
        }
        j.abortos.delete(msg.n);
        break;
      }
      case 'abortar': {
        const j = jogoConvidado;
        const ctrl = j && j.abortos.get(msg.n);
        if (ctrl) ctrl.abort();
        break;
      }
      case 'fim': {
        const j = jogoConvidado;
        if (!j) return;
        j.espelho.atualizar(msg.s);
        if (msg.torneio) return; // o placar do torneio vem em seguida
        if (j.fila) {
          await assistir(j, () => {});
          if (jogoConvidado !== j) return;
          j.espelho.atualizar(msg.s);
        }
        const escolha = await j.ui.mostrarFim({ partida: j.espelho, vencedores: msg.vencedores, stats: null });
        if (convidado !== c) return;
        if (escolha === 'menu') {
          c.sair();
          convidado = null;
          menu();
        } else telaEspera(ultimoLobby);
        break;
      }
      case 'cancelada':
        if (jogoConvidado) {
          jogoConvidado.ui.cancelar();
          jogoConvidado = null;
          telaEspera(ultimoLobby);
        }
        break;
    }
  };
}

function iniciarComoConvidado(c, msg) {
  idPartida++;
  const def = JOGOS[msg.jogo];
  const ui = new def.UI(raiz);
  prepararMesa(ui, { online: true, tempo: msg.tempo, fotos: msg.fotos, espectador: !!msg.plateia });
  const espelho = new PartidaEspelho(msg.assento);
  espelho.atualizar(msg.s);
  const agente = ui.criarAgenteHumano(msg.assento);
  jogoConvidado = { ui, espelho, agente, abortos: new Map(), escala: msg.escala, espera: 0, fila: msg.plateia ? Promise.resolve() : null };
  ui.iniciarMesa(espelho, {
    humanos: [msg.assento],
    niveis: msg.niveis,
    escala: msg.escala,
    aoSair: sairDaSala,
  });
}

// ---------------------------------------------------------------------------
if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
  // Versão nova instalada: recarrega na hora, se ninguém estiver jogando.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (tinha && !sala && !convidado && !mesaAtual) location.reload();
  });
}
arte.aplicarAparencia();

// Link de convite: ?sala=CODIGO abre direto a tela de entrar.
const codigoDoLink = new URLSearchParams(location.search).get('sala');
if (codigoDoLink) {
  history.replaceState(null, '', location.pathname);
  telaOnline(codigoDoLink.toUpperCase().slice(0, 5));
} else {
  menu();
}
