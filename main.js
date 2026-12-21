// main.js — inicialização: liga motor, bots e interface; salva configurações e estatísticas.
import { Partida } from './engine.js';
import { criarBot } from './bots.js';
import { UI, Cancelada, FimDosHumanos } from './ui.js';

const CHAVE_CONFIG = 'cacheta.config';
const CHAVE_STATS = 'cacheta.stats';
const NOMES_BOTS = ['Bolsonaro', 'Lula', 'Neymar', 'Trump', 'Putin'];
const CONFIG_PADRAO = {
  humanos: ['Você'],
  nBots: 3,
  mesmoNivel: true,
  nivelTodos: 2,
  niveis: [2, 2, 2, 2, 2],
  velocidade: 'normal',
  coringas: true,
};
const STATS_PADRAO = {
  partidas: 0,
  vitorias: 0,
  empates: 0,
  porNivel: { 1: { p: 0, v: 0 }, 2: { p: 0, v: 0 }, 3: { p: 0, v: 0 } },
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

const ui = new UI(document.getElementById('app'));
let idPartida = 0;

function menu() {
  idPartida++;
  const config = ler(CHAVE_CONFIG, CONFIG_PADRAO);
  if (!Array.isArray(config.humanos) || !config.humanos.length) config.humanos = ['Você'];
  ui.mostrarMenu({
    config,
    stats: ler(CHAVE_STATS, STATS_PADRAO),
    nomesBots: NOMES_BOTS,
    aoJogar: (cfg) => {
      gravar(CHAVE_CONFIG, cfg);
      jogar(cfg);
    },
  });
}

async function jogar(cfg) {
  const meuId = ++idPartida;
  const humanos = cfg.humanos.slice(0, 4).map((n, i) => String(n || '').trim() || `Jogador ${i + 1}`);
  const nBots = Math.max(humanos.length === 1 ? 1 : 0, Math.min(6 - humanos.length, cfg.nBots));
  const niveis = Array.from({ length: nBots }, (_, i) => (cfg.mesmoNivel ? cfg.nivelTodos : cfg.niveis[i] || 2));
  const escala = cfg.velocidade === 'rapida' ? 0.5 : 1;
  const jogadores = [
    ...humanos.map((nome, i) => ({ nome, agente: ui.criarAgenteHumano(i) })),
    // A velocidade muda o ritmo das jogadas; o tempo de reação para furar é sempre o mesmo.
    ...niveis.map((n, i) => ({ nome: NOMES_BOTS[i], agente: criarBot(n, { escalaTempo: escala }) })),
  ];
  const partida = new Partida({
    jogadores,
    opcoes: { coringas: cfg.coringas !== false },
    aoEvento: (e, p) => ui.onEvento(e, p),
  });
  ui.iniciarMesa(partida, {
    humanos: humanos.map((_, i) => i),
    niveis: [...humanos.map(() => null), ...niveis],
    escala,
    aoSair: menu,
  });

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
  if (humanos.length === 1) {
    stats = ler(CHAVE_STATS, STATS_PADRAO);
    const nivelMax = Math.max(...niveis);
    stats.porNivel[nivelMax] = stats.porNivel[nivelMax] || { p: 0, v: 0 };
    stats.partidas++;
    stats.porNivel[nivelMax].p++;
    if (vencedores && vencedores.includes(0)) {
      if (vencedores.length === 1) {
        stats.vitorias++;
        stats.porNivel[nivelMax].v++;
      } else stats.empates++;
    }
    gravar(CHAVE_STATS, stats);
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
