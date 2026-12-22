// main.js — inicialização: escolhe o jogo, monta jogadores (pessoas e bots),
// liga motor e interface e guarda configurações e estatísticas.
import { Partida } from './engine.js';
import { criarBot } from './bots.js';
import { PartidaCopas, criarBotCopas } from './copas.js';
import { PartidaCanastra, criarBotCanastra } from './canastra.js';
import { Cancelada, FimDosHumanos } from './comum.js';
import { UICacheta, REGRAS_CACHETA } from './ui.js';
import { UICopas, REGRAS_COPAS } from './ui-copas.js';
import { UICanastra, REGRAS_CANASTRA } from './ui-canastra.js';
import { mostrarMenu, totalDeJogadores, botsDaPartida } from './menu.js';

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
  coringas: true,
  canastraModo: 4,
  juntos: true,
};
const STATS_PADRAO = {
  partidas: 0,
  vitorias: 0,
  empates: 0,
  porNivel: { 1: { p: 0, v: 0 }, 2: { p: 0, v: 0 }, 3: { p: 0, v: 0 } },
};
// A Cacheta mantém a chave antiga, para não perder as estatísticas já salvas.
const CHAVE_STATS = { cacheta: 'cacheta.stats', copas: 'copas.stats', canastra: 'canastra.stats' };

const JOGOS = {
  cacheta: { UI: UICacheta, regras: REGRAS_CACHETA, Partida, criarBot },
  copas: { UI: UICopas, regras: REGRAS_COPAS, Partida: PartidaCopas, criarBot: criarBotCopas },
  canastra: { UI: UICanastra, regras: REGRAS_CANASTRA, Partida: PartidaCanastra, criarBot: criarBotCanastra },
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

const raiz = document.getElementById('app');
let idPartida = 0;

function menu() {
  idPartida++;
  const config = ler(CHAVE_CONFIG, CONFIG_PADRAO);
  if (!Array.isArray(config.humanos) || !config.humanos.length) config.humanos = ['Você'];
  if (!JOGOS[config.jogo]) config.jogo = 'cacheta';
  mostrarMenu(raiz, {
    config,
    statsDe: (jogo) => ler(CHAVE_STATS[jogo], STATS_PADRAO),
    nomesBots: NOMES_BOTS,
    regrasDe: (jogo) => JOGOS[jogo].regras,
    aoJogar: (cfg) => {
      gravar(CHAVE_CONFIG, cfg);
      jogar(cfg);
    },
  });
}

// Lugares das pessoas na mesa. Na Canastra em duplas, 2 pessoas podem ser parceiras (0 e 2).
function lugaresDasPessoas(cfg, total) {
  const h = cfg.humanos.length;
  if (cfg.jogo === 'canastra' && total === 4 && h === 2 && cfg.juntos) return [0, 2];
  return Array.from({ length: h }, (_, i) => i);
}

async function jogar(cfg) {
  const meuId = ++idPartida;
  const def = JOGOS[cfg.jogo];
  const nomesPessoas = cfg.humanos.map((n, i) => String(n || '').trim() || `Jogador ${i + 1}`);
  const total = totalDeJogadores(cfg);
  const nBots = botsDaPartida(cfg);
  const niveisBots = Array.from({ length: nBots }, (_, i) => (cfg.mesmoNivel ? cfg.nivelTodos : cfg.niveis[i] || 2));
  const escala = cfg.velocidade === 'rapida' ? 0.5 : 1;
  const lugares = lugaresDasPessoas(cfg, total);

  const ui = new def.UI(raiz);
  const jogadores = [];
  const niveis = [];
  let b = 0;
  for (let i = 0; i < total; i++) {
    const p = lugares.indexOf(i);
    if (p >= 0) {
      jogadores.push({ nome: nomesPessoas[p], agente: ui.criarAgenteHumano(i) });
      niveis.push(null);
    } else {
      // A velocidade muda o ritmo das jogadas; o tempo de reação para furar é sempre o mesmo.
      jogadores.push({ nome: NOMES_BOTS[b], agente: def.criarBot(niveisBots[b], { escalaTempo: escala }) });
      niveis.push(niveisBots[b]);
      b++;
    }
  }
  const opcoes = cfg.jogo === 'cacheta' ? { coringas: cfg.coringas !== false } : {};
  const partida = new def.Partida({ jogadores, opcoes, aoEvento: (e, p) => ui.onEvento(e, p) });
  ui.iniciarMesa(partida, { humanos: lugares, niveis, escala, aoSair: menu });

  let vencedores = null;
  try {
    vencedores = await partida.jogar();
  } catch (err) {
    if (meuId !== idPartida || err instanceof Cancelada) return;
    if (!(err instanceof FimDosHumanos)) {
      console.error(err);
      alert('Erro inesperado: ' + err.message);
      menu();
      return;
    }
  }
  if (meuId !== idPartida) return;

  // Estatísticas só contam partidas de uma pessoa contra bots.
  let stats = null;
  if (lugares.length === 1 && nBots > 0) {
    const chave = CHAVE_STATS[cfg.jogo];
    stats = ler(chave, STATS_PADRAO);
    const nivelMax = Math.max(...niveisBots);
    stats.porNivel[nivelMax] = stats.porNivel[nivelMax] || { p: 0, v: 0 };
    stats.partidas++;
    stats.porNivel[nivelMax].p++;
    const ganhou = vencedores && vencedores.includes(lugares[0]);
    const empate = ganhou && cfg.jogo !== 'canastra' && vencedores.length > 1;
    if (ganhou && !empate) {
      stats.vitorias++;
      stats.porNivel[nivelMax].v++;
    }
    if (empate) stats.empates++;
    gravar(chave, stats);
  }

  const escolha = await ui.mostrarFim({ partida, vencedores, stats });
  if (meuId !== idPartida) return;
  if (escolha === 'novamente') jogar(cfg);
  else menu();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

menu();
